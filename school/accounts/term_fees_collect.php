<?php
include_once("../connections/connection.php");
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Daily Fees Collected</title>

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
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">DAILY FEES COLLECTION</td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Please Select Date below</td> 
                                                </tr>
      <form name="frm" action ="" method="post">
                                                            
        <tr>
          <td colspan="3">Select Academic Year&nbsp;&nbsp;&nbsp;
            <select name="year" required = "required">
              <option value=""> ------ Select Year -------</option>
              <option value="2012"> 2011/2012 </option>
              <option value="2013">2012/2013 </option>
            </select>
&nbsp;&nbsp;
		Select Term
        <select name="term" required = "required">
          <option value="" > ----- Select Term ----- </option>
          <option value="1"> First Term </option>
          <option value="2"> Second Term</option>
          <option value="3"> Third Term </option>
        </select></td> </tr>
         
          
   
                                    <tr id='bgg'>
                                                              <td width="16%"></td> <td>
                  <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/>
                  </td> 
                                                        <td></td></tr>
                                                        
          </form>           
          
          
          <tr>    
          		<td colspan="3"> 
                <?php
				if(isset($_POST['send']))
				{
					$yr = $_POST['year'];
					$trm = $_POST['term'];
					
					$csession = $yr.''.$trm;
					
					
					
					$query = mysql_query("SELECT sum(amount) as amt from schoolacc.fees_pay_tb
											WHERE session = '$csession'");
					$row = mysql_fetch_array($query);
					
					echo " Total feed collected in term ". $trm . " is ". $row['amt'];
				}
				
				
				
				?>
                </td>
                
             
          
          </tr>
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