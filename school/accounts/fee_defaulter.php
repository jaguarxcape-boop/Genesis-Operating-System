<?php
include_once("../connections/connection.php");

	//get current session 
	
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Fees Defaulters</title>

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
                                               		    <td class="ui-corner-top" colspan="5" style="padding:1%;"> FEES DEFAULTERS</td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="7" style="color:#09C; font-weight:bold;">Please Select Date below</td> 
                                                </tr>
      <form name="frm" action ="" method="post">
                                                            
        <tr>
          <td colspan="5" class="gred">Select Class&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
            <select name="class" required = "required">
            <option value=""> --- Select Class ---</option>
        <?php
			
					$classquery= mysql_query("SELECT cid, class, levelid from schoolinfo.class
												order by levelid, class");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
            <option value="<?php  echo $classrow['cid']; ?>"> <?php  echo $classrow['class']; ?></option>
            <?php
			
					}
			?>
     </select> 
            
</td> 
          </tr>
         
          
   
                                    <tr id='bgg'>
                                                              <td width="9%"></td> <td width="40%" align="center">
                  <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/>
                  </td> 
                                                        <td colspan="3"></td></tr>
                                                        
          </form>           
          
          
          <tr>    
          		<td colspan="7">
                <?php
				if(isset($_POST['send']))
				{
					$cid = $_POST['class'];
					
				$cls = mysql_query("SELECT  levelid from schoolinfo.class
									where  cid = '$cid'");
				$scls = mysql_fetch_array($cls);
				$lv = $scls['levelid'];
				
				
				/////////////////////////
				
					
					$qu_ses = mysql_query("SELECT session from schoolassess.current_session");
					$sess = mysql_fetch_array($qu_ses);
					$gt_sess = $sess['session'];
				
					$num = 1;
						
						if(($cid == ''))
						{
							echo "Please make sure your select class before submiting"; exit;
						}
						
						else 
						{
						
						$query = mysql_query("SELECT concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, regno,
										t1.amount_left,t1.amount_paid, t1.studid from schoolacc.student_fees_list as t1
										left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
										WHERE t1.full = 0 and t1.cid = '$cid' and session ='$gt_sess' and transfere = 0 and dead = 0 and completed = 0
										order by lname, fname") or die(mysql_error());
						}
						
						$qu_class = mysql_query("SELECT class from schoolinfo.class WHERE cid = '$cid'");
						$rw_class = mysql_fetch_array($qu_class);
						$class = $rw_class['class'];
	
					?>
              </td>
              
                    </tr>
                    
                    <tr align="center">
                    	<td colspan="5"  style="font-weight:bold; color:#006"> <?php  echo "LIST OF FEES DEFAULTERS IN ". $class;  ?></td>
                    
                    </tr>
                    
                    <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px">
                    <td > No.</td>
                     <td > Name of Student	</td>
                      <td width="17%" > Student ID	</td>
                      
                        <td width="18%" > Amount Paid	</td>
                         <td width="16%" > Amount Left	</td>
                          
                  </tr>
                  
                  <?php
				  while($row = mysql_fetch_array($query))
				  {
					  if($num%2 ==1)
					  {
				  ?>
					 
                    
                    <tr style="background-color:#DDD">
                    <td > <?php  echo $num; ?></td>
                     <td > <?php  echo $row['name']; ?>	</td>
                      <td >  <?php  echo $row['regno']; ?></td>
                       
                        <td >  <?php  echo $row['amount_paid']; ?>	</td>
                         <td >  <?php  echo $row['amount_left']; ?>	</td>
                          
                  </tr>
                   
                   <?php
					  }
                    if($num%2 == 0)
					  {
				  ?>
					 
                    
                    <tr style="background-color:#AAA">
                   <td > <?php  echo $num; ?></td>
                     <td > <?php  echo $row['name']; ?>	</td>
                      <td >  <?php  echo $row['regno']; ?></td>
                       
                        <td >  <?php  echo $row['amount_paid']; ?>	</td>
                         <td >  <?php  echo $row['amount_left']; ?>	</td>
                  </tr>
                   
                   <?php
					  }
				   $num++;
				  }
                   ?>
				   <tr>
                   		<td colspan="2" align="right"> 
                        	<form action="fee_defaulter_p.php" method="post" target="_blank">
                            <input type="hidden" name="class" value="<?php echo $cid; ?>" />
                            <input type="submit" name="print" value="Print" id="send" />
                            </form>
                            </td>
                            <td colspan="2"> 
                            <form action="fee_defaulter_each1_on.php" method="post" >
                            <input type="hidden" name="class" value="<?php echo $cid; ?>" />
                            <input type="submit" name="print_d" value="Print Each Pupil" id="send" />
                            </form>
                        </td>
                         <td colspan="1"> 
                            <form action="fee_defaulter_each2_on.php" method="post" >
                            <input type="hidden" name="class" value="<?php echo $cid; ?>" />
                            <input type="submit" name="print_d" value="Print Zero Payment" id="send" />
                            </form>
                        </td>
                   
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