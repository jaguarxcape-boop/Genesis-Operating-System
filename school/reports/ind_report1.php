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
<title>St Francis' - Fees Editing</title>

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
                                               		    <td class="ui-corner-top" colspan="5" style="padding:1%;">STUDENT'S FEES PAYMENT DETAILS</td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="7" style="color:#09C; font-weight:bold;">Please Student ID below</td> 
                                                </tr>
      <form name="frm"  action="ind_report.php" method="post" target="_blank">
                                                            
        <tr>
          <td colspan="5" class="gred">Student ID&nbsp;&nbsp;&nbsp;&nbsp;
            <input type="text" name="studid" size="30"  />  &nbsp; &nbsp; &nbsp; 
       Session 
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
                                                        <td colspan="3"></td></tr>
                                                        
          </form>           
          
          
          <tr>    
          		<td colspan="7">
                
              </td>
              
                    </tr>
                    
                    <tr align="center">
                    	<td colspan="5"  style="font-weight:bold; color:#006"> </td>
                    
                    </tr>
                    
                    <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px">
                    
                   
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