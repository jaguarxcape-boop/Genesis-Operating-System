<?php
include_once("../connections/connection.php");

	//get current session 
	
	
	
		
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>PTA fees</title>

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
                                               		    <td class="ui-corner-top" colspan="6" style="padding:1%;"> PTA FEES</td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="8" style="color:#09C; font-weight:bold;">Please Select Date below</td> 
                                                </tr>
      <form name="frm" action ="" method="post">
                                                            
        <tr>
          <td colspan="6" class="gred">Session&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
            <select name="sess" required = "required">
        <option value=""> --- Select Session ---</option>
       <?php
	  
	   	$gt_ses = mysql_query("SELECT session from schoolinfo.academic_year
								ORDER by SESSION desc");
				while($rs_sess = mysql_fetch_array($gt_ses))
				{
	   ?>
       <option value="<?php echo $rs_sess['session']; ?>">  <?php echo $rs_sess['session']; ?></option>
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
                                                        <td colspan="4"></td></tr>
                                                        
          </form>           
          
          
          <tr>    
          		<td colspan="8">
                <?php
				if(isset($_POST['send']))
				{
					$gt_sess = $_POST['sess'];
					
					$num = 1;
					
						
						if(($gt_sess == ''))
						{
							echo "Please make sure your select session before submiting"; exit;
						}
						
						else 
						{
							
							
							
						$query = mysql_query("SELECT distinct(t1.studid), concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name,
										 regno,t1.studid,
										t1.amount_paid, t1.pta, t3.class
										from schoolacc.student_fees_list as t1
										left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
										left JOIN schoolinfo.class as t3 on t3.cid = t1.cid
										WHERE t1.session = '$gt_sess' AND t1.full= 1
										AND t2.ngoid   = 'N' 
										order by lname, fname") or die(mysql_error());
										
										
							
						}
						
						
					?>
              </td>
              
                    </tr>
                    
                    <tr align="center">
                    	<td colspan="6"  style="font-weight:bold; color:#006">&nbsp;</td>
                    
                    </tr>
                    
                    <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px">
                    <td > No.</td>
                     <td > Name of Student	</td>
                      <td width="13%" > Student ID	</td>
                      <td width="11%" >Class</td>
                      
                        <td width="14%" > Amount Paid	</td>
                         <td width="13%" > PTA</td>
                          
                  </tr>
                  
                  <?php
				   $psum = 0;
				  while($row = mysql_fetch_array($query))
				  {
					  $pt = $row['pta'];
					  $psum += $pt;
					  if($num%2 ==1)
					  {
				  ?>
					 
                    
                    <tr style="background-color:#DDD">
                    <td > <?php  echo $num; ?></td>
                     <td > <?php  echo $row['name']; ?>	</td>
                      <td >  <?php  echo $row['regno']; ?></td>
                      <td ><?php  echo $row['class']; ?></td>
                       
                        <td >  <?php  echo $row['amount_paid']; ?>	</td>
                         <td >  <?php  echo $pt; ?>	</td>
                          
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
                      <td ><?php  echo $row['class']; ?></td>
                       
                        <td >  <?php  echo $row['amount_paid']; ?>	</td>
                         <td >  <?php  echo $row['pta']; ?>	</td>
                  </tr>
                   
                   <?php
					  }
				   $num++;
				  }
                   ?>
				   <tr >
                   		<td align="right">&nbsp; 
                        	
                     </td>
                   		<td align="right">&nbsp;</td>
                   		<td colspan="2" align="right" bgcolor="#FFFFFF"><h2><strong>Total</strong></h2></td>
                            <td bgcolor="#FFFFFF"><h2> <?php   ?></h2></td>
                            <td bgcolor="#FFFFFF"> 
				              <h2><strong>
			                  <?php    
					echo $psum;
				?>
                     </strong></h2></td>
                   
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