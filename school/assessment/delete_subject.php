<?php
include_once("../connections/connection.php");

	//get current session 
	$qu_ses = mysql_query("SELECT session from schoolassess.current_session");
	$sess = mysql_fetch_array($qu_ses);
	$gt_sess = $sess['session'];
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Subject Editting</title>

<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />

<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js"> </script>
<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
	
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
               		  <tr>
                                        
                                        	
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                               		  <tr class="me">
                                               		    <td class="ui-corner-top" colspan="6" style="padding:1%;">STUDENT SUBJECT DELETION LIST</td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="8" style="color:#09C; font-weight:bold;">Please Student ID below</td> 
                                                </tr>
      <form name="frm" action ="" method="post">
                                                            
        <tr>
          <td colspan="6" class="gred">Student ID&nbsp;&nbsp;&nbsp;&nbsp;
            <input type="text" name="studid" size="30"  /> 
            
</td> 
          </tr>
         
          
   
                                    <tr id='bgg'>
                                                              <td width="20%"></td> <td width="43%" align="center">
                  <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/>
                  </td> 
                                                        <td colspan="4"></td></tr>
                                                        
          </form>           
          
          
          <tr>    
          		<td colspan="8">
                <?php
				if(isset($_POST['send']))
				{
					$studid = $_POST['studid'];
					
					$num = 1;
						
						if(($studid == ''))
						{
							echo "Please make sure you have entered student ID before submiting"; exit;
						}
						
						else 
						{
						
						$result = "SELECT t1.code, t1.cid,subject_name, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname, ' ')) as name,
									t2.regno, t1.studid
									from schoolassess.assessment as t1 
									left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
									left JOIN schoolinfo.subject as t3 on t3.code = t1.code
									WHERE t2.regno = '$studid' and t1.session ='$gt_sess'";
						}
						$query = mysql_query($result)or die(mysql_error());
						$query1 = mysql_query($result)or die(mysql_error());
						$rw_name = mysql_fetch_array($query1);
	
					?>
              </td>
              
                    </tr>
                    
                    <tr align="center">
                    	<td colspan="6"  style="font-weight:bold; color:#006"> <?php  echo "Name : ".strtoupper($rw_name['name']) . " Student ID : " . strtoupper($rw_name['regno']);  ?></td>
                    
                    </tr>
                    
                    <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px">
                    <td > No.</td>
                     <td >Subject Code</td>
                      <td  >Subject Name</td>
                      <td >&nbsp;</td>
                      </tr>
                  
                  <?php
				  while($row = mysql_fetch_array($query))
				  {   
				    $thid = $row['studid'];
					  if($num%2 ==1)
					  {
				  ?>
					 
                    
                    <tr style="background-color:#DDD">
                    <td > <?php  echo $num; ?></td>
                       <td>  <?php 
					   
					    echo $row['code'];
						
					  
					  ?></td>
                        <td width="18%" >  <?php  echo $row['subject_name']; ?>	</td>
                        <td width="19%" >
                         &nbsp; &nbsp;&nbsp;
           <a href="delete_subject1.php?code=<?php  echo $row['code']; ?>&csess=<?php echo $gt_sess;?>&studid=<?php echo $thid; ?>"> <img src="../image/close1.png" alt="Delete" /></a>
                        </td>
                          
                    </tr>
                   
                   <?php
					  }
                    if($num%2 == 0)
					  {
				  ?>
					 
                    
                    <tr style="background-color:#AAA">
                    <td > <?php  echo $num; ?></td>
                       <td>  <?php  echo $row['code']; ?></td>
                        <td  >  <?php  echo $row['subject_name']; ?>	</td>
                        <td >
                       &nbsp; &nbsp;&nbsp;
           <a href="delete_subject1.php?code=<?php  echo $row['code']; ?>&csess =<?php echo $gt_sess;?>&studid=<?php echo $row['studid']; ?>"> <img src="../image/close1.png" alt="Delete" /></a>
                        </td>
                         </tr>
                   
                   <?php
					  }
				   $num++;
				  }
                   ?>
				   <tr>
                   <form name="gts" action="delete_subject2.php" method="get" >
                   		<td colspan="6" align="center">
                        <input type="hidden" name="csess" value="<?php  echo $gt_sess; ?>" />
                        <input type="hidden" name="studid" value="<?php echo $thid; ?>" />
                        <input type="submit" name="delete" value="Delete All" class="ui-corner-all" id='send'/> 
                        	
                        </td>
                   </form>
                   </tr>
				   
                   
                  <?php 
				}
				
				
				
				?>
                
             
          
        
                                              </table>
                                                
                                                
                                                
                                                
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
        </td>
                                                
                                                
                                                
                                                
                                            
                                        
                                  </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                   
        
        
</div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>